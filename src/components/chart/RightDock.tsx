import React, { useState } from 'react';
import {
  List,
  Bell,
  Newspaper,
  Flame,
  Calendar,
  Lightbulb,
  Calculator,
  Plus,
  Trash2,
  Flag,
  ChevronDown,
  Power,
  ExternalLink,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SymbolLogo } from '../SymbolLogo';
import { TradingViewWidget } from '../TradingViewWidget';
import {
  formatPrice,
  formatPercent,
  formatSigned,
  formatCompact,
  getShortTicker,
  getTechRating,
  getWidgetChartSymbol,
} from '../../utils/format';
import { FlagColor } from '../../types/market';

type DockTab = 'watchlist' | 'alerts' | 'news' | 'hotlists' | 'calendar' | 'ideas' | 'calc' | null;

const FLAG_HEX: Record<FlagColor, string> = {
  none: 'transparent',
  red: '#f23645',
  blue: '#2962ff',
  green: '#089981',
  orange: '#ff9800',
  purple: '#9c27b0',
};

interface RightDockProps {
  onOpenAlertModal: () => void;
  mobileSheet?: boolean;
  onCloseMobileSheet?: () => void;
}

export const RightDock: React.FC<RightDockProps> = ({
  onOpenAlertModal,
  mobileSheet = false,
  onCloseMobileSheet,
}) => {
  const {
    theme,
    quotes,
    activePane,
    updateActivePane,
    watchlists,
    activeWatchlistId,
    setActiveWatchlistId,
    removeSymbolFromWatchlist,
    cycleSymbolFlag,
    createWatchlist,
    openSearchModal,
    openSymbolPage,
    alerts,
    deleteAlert,
    toggleAlert,
    ideas,
    setSelectedIdea,
    setPublishIdeaOpen,
    getPrice,
  } = useApp();

  const [activeTab, setActiveTab] = useState<DockTab>('watchlist');
  const [wlMenuOpen, setWlMenuOpen] = useState(false);
  const [newWlName, setNewWlName] = useState('');
  const [showTechGauge, setShowTechGauge] = useState(false);
  const [newsMode, setNewsMode] = useState<'symbol' | 'all_symbols'>('symbol');

  // Position risk calculator state
  const curPrice = getPrice(activePane.symbol);
  const [calcDeposit, setCalcDeposit] = useState('10000');
  const [calcRiskPct, setCalcRiskPct] = useState('1.5');
  const [calcEntry, setCalcEntry] = useState('');
  const [calcStop, setCalcStop] = useState('');
  const [calcTake, setCalcTake] = useState('');

  const activeWatchlist = watchlists.find((w) => w.id === activeWatchlistId) || watchlists[0];
  const activeQuote = quotes[activePane.symbol];
  const rating = getTechRating(activeQuote?.recommend);

  const toggleTab = (t: DockTab) => {
    setActiveTab((prev) => (prev === t ? null : t));
  };

  const entryVal = Number(calcEntry) || curPrice;
  const stopVal = Number(calcStop) || +(curPrice * 0.97).toFixed(2);
  const takeVal = Number(calcTake) || +(curPrice * 1.06).toFixed(2);
  const riskUsd = ((Number(calcDeposit) || 0) * (Number(calcRiskPct) || 0)) / 100;
  const stopDist = Math.abs(entryVal - stopVal);
  const takeDist = Math.abs(takeVal - entryVal);
  const posSize = stopDist > 0 ? riskUsd / stopDist : 0;
  const rrRatio = stopDist > 0 ? takeDist / stopDist : 0;

  const railItems: { id: Exclude<DockTab, null>; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'watchlist', label: 'Котировки и детали', icon: <List className="w-[18px] h-[18px]" /> },
    {
      id: 'alerts',
      label: 'Оповещения',
      icon: <Bell className="w-[18px] h-[18px]" />,
      badge: alerts.filter((a) => a.active).length,
    },
    { id: 'news', label: 'Лента новостей', icon: <Newspaper className="w-[18px] h-[18px]" /> },
    { id: 'hotlists', label: 'Лидеры рынка', icon: <Flame className="w-[18px] h-[18px]" /> },
    { id: 'calendar', label: 'Экономический календарь', icon: <Calendar className="w-[18px] h-[18px]" /> },
    { id: 'ideas', label: 'Идеи сообщества', icon: <Lightbulb className="w-[18px] h-[18px]" /> },
    { id: 'calc', label: 'Калькулятор риска', icon: <Calculator className="w-[18px] h-[18px]" /> },
  ];

  const symbolIdeas = ideas.filter(
    (i) =>
      i.symbol === activePane.symbol ||
      i.symbolShort.toLowerCase() === getShortTicker(activePane.symbol).toLowerCase()
  );

  return (
    <div
      className={
        mobileSheet
          ? 'flex w-full h-full bg-white dark:bg-[#131722]'
          : 'hidden md:flex h-full shrink-0 border-l border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#131722]'
      }
    >
      {/* Active Collapsible Panel */}
      {(activeTab || mobileSheet) && (
        <div
          className={
            mobileSheet
              ? 'flex-1 min-w-0 h-full flex flex-col border-r border-[#e0e3eb] dark:border-[#2a2e39] overflow-hidden'
              : 'w-[285px] lg:w-[310px] h-full flex flex-col border-r border-[#e0e3eb] dark:border-[#2a2e39] overflow-hidden'
          }
        >
          {/* WATCHLIST TAB */}
          {activeTab === 'watchlist' && (
            <>
              {/* Header */}
              <div className="h-[38px] px-3 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between gap-2 shrink-0 relative">
                <button
                  onClick={() => setWlMenuOpen(!wlMenuOpen)}
                  className="flex items-center gap-1 text-[13px] font-bold truncate hover:text-[#2962ff]"
                >
                  <span className="truncate">{activeWatchlist.name}</span>
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => openSearchModal('watchlist')}
                    className="p-1 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#131722] dark:text-[#d1d4dc]"
                    title="Добавить инструмент в список"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => (mobileSheet ? onCloseMobileSheet?.() : setActiveTab(null))}
                    className="p-1 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#787b86]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {wlMenuOpen && (
                  <div className="absolute left-2 top-[38px] right-2 bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] rounded-xl shadow-2xl p-1.5 z-40">
                    {watchlists.map((w) => (
                      <button
                        key={w.id}
                        onClick={() => {
                          setActiveWatchlistId(w.id);
                          setWlMenuOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[12px] flex items-center justify-between ${
                          w.id === activeWatchlistId
                            ? 'bg-[#2962ff]/15 text-[#2962ff] font-bold'
                            : 'hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]'
                        }`}
                      >
                        <span className="truncate">{w.name}</span>
                        <span className="text-[11px] opacity-60">{w.symbols.length}</span>
                      </button>
                    ))}
                    <div className="border-t border-[#e0e3eb] dark:border-[#2a2e39] mt-1.5 pt-1.5 flex gap-1">
                      <input
                        type="text"
                        value={newWlName}
                        onChange={(e) => setNewWlName(e.target.value)}
                        placeholder="Новый список..."
                        className="flex-1 h-7 px-2 rounded bg-[#f0f3fa] dark:bg-[#131722] text-[12px] outline-none"
                      />
                      <button
                        onClick={() => {
                          if (!newWlName.trim()) return;
                          createWatchlist(newWlName.trim());
                          setNewWlName('');
                          setWlMenuOpen(false);
                        }}
                        className="px-2 h-7 rounded bg-[#2962ff] text-white text-[11px] font-semibold"
                      >
                        Создать
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Column headers */}
              <div className="px-3 py-1.5 border-b border-[#e0e3eb] dark:border-[#2a2e39] grid grid-cols-[1fr_72px_68px] text-[11px] text-[#787b86] font-medium shrink-0">
                <span>Инструмент</span>
                <span className="text-right">Посл.</span>
                <span className="text-right">Изм. %</span>
              </div>

              {/* Symbols list */}
              <div className="flex-1 overflow-y-auto divide-y divide-[#e0e3eb]/40 dark:divide-[#2a2e39]/40">
                {activeWatchlist.symbols.map((entry) => {
                  const q = quotes[entry.fullSymbol];
                  const isActive = activePane.symbol === entry.fullSymbol;
                  const chg = q?.change ?? null;
                  return (
                    <div
                      key={entry.fullSymbol}
                      onClick={() => updateActivePane({ symbol: entry.fullSymbol })}
                      className={`group px-2.5 py-2 grid grid-cols-[1fr_72px_68px] items-center cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[#2962ff]/12 dark:bg-[#2962ff]/20'
                          : 'hover:bg-[#f0f3fa] dark:hover:bg-[#1e222d]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            cycleSymbolFlag(entry.fullSymbol);
                          }}
                          title="Пометить флажком"
                          className="shrink-0 opacity-70 hover:opacity-100"
                        >
                          <Flag
                            className="w-3 h-3"
                            style={{
                              color: entry.flag && entry.flag !== 'none' ? FLAG_HEX[entry.flag] : '#787b86',
                              fill: entry.flag && entry.flag !== 'none' ? FLAG_HEX[entry.flag] : 'none',
                            }}
                          />
                        </button>
                        <SymbolLogo
                          fullSymbol={entry.fullSymbol}
                          logoid={q?.logoid}
                          baseLogoid={q?.baseLogoid}
                          currencyLogoid={q?.currencyLogoid}
                          size={18}
                        />
                        <div className="min-w-0">
                          <div className="text-[12px] font-bold truncate leading-tight">
                            {getShortTicker(entry.fullSymbol)}
                          </div>
                          <div className="text-[10px] text-[#787b86] truncate leading-tight">
                            {q?.description || entry.fullSymbol}
                          </div>
                        </div>
                      </div>

                      <div className="text-right text-[12px] font-semibold tabular-nums">
                        {formatPrice(q?.close, q?.currency)}
                      </div>

                      <div className="text-right flex items-center justify-end gap-1">
                        <span
                          className={`text-[12px] font-semibold tabular-nums ${
                            chg === null ? 'text-[#787b86]' : chg >= 0 ? 'text-[#089981]' : 'text-[#f23645]'
                          }`}
                        >
                          {formatPercent(chg)}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            removeSymbolFromWatchlist(entry.fullSymbol);
                          }}
                          className="hidden group-hover:inline-flex p-0.5 text-[#787b86] hover:text-[#f23645]"
                          title="Удалить из списка"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bottom Symbol Details Card (1:1 TradingView Right Sidebar bottom block!) */}
              <div className="border-t border-[#e0e3eb] dark:border-[#2a2e39] p-3 bg-[#f8f9fd] dark:bg-[#181c27] shrink-0 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <SymbolLogo
                      fullSymbol={activePane.symbol}
                      logoid={activeQuote?.logoid}
                      baseLogoid={activeQuote?.baseLogoid}
                      currencyLogoid={activeQuote?.currencyLogoid}
                      size={24}
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold truncate">
                        {getShortTicker(activePane.symbol)}
                      </div>
                      <div className="text-[11px] text-[#787b86] truncate">
                        {activeQuote?.description || activePane.symbol}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => openSymbolPage(activePane.symbol)}
                    className="p-1 rounded hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39] text-[#787b86] hover:text-[#2962ff]"
                    title="Полная страница инструмента"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-baseline gap-2 tabular-nums">
                  <span className="text-[22px] font-bold leading-none">
                    {formatPrice(activeQuote?.close, activeQuote?.currency)}
                  </span>
                  <span className="text-[11px] text-[#787b86]">{activeQuote?.currency || ''}</span>
                  <span
                    className={`text-[12px] font-semibold ${
                      (activeQuote?.change ?? 0) >= 0 ? 'text-[#089981]' : 'text-[#f23645]'
                    }`}
                  >
                    {formatSigned(activeQuote?.changeAbs)} ({formatPercent(activeQuote?.change)})
                  </span>
                </div>

                {/* Day range */}
                {activeQuote?.low != null && activeQuote?.high != null && activeQuote?.close != null && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-[#787b86] tabular-nums">
                      <span>Мин: {formatPrice(activeQuote.low)}</span>
                      <span>Диапазон дня</span>
                      <span>Макс: {formatPrice(activeQuote.high)}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#e0e3eb] dark:bg-[#2a2e39] relative overflow-hidden">
                      <div
                        className="absolute top-0 bottom-0 left-0 bg-[#2962ff] rounded-full"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(
                              4,
                              ((activeQuote.close - activeQuote.low) /
                                Math.max(0.0001, activeQuote.high - activeQuote.low)) *
                                100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-[#787b86]">Объём</span>
                    <span className="font-semibold tabular-nums">{formatCompact(activeQuote?.volume)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#787b86]">Кап-ция</span>
                    <span className="font-semibold tabular-nums">{formatCompact(activeQuote?.marketCap)}</span>
                  </div>
                  <div className="flex justify-between col-span-2 items-center pt-1">
                    <span className="text-[#787b86]">Теханализ</span>
                    <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${rating.colorClass} ${rating.bgClass}`}>
                      {rating.label}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setShowTechGauge(!showTechGauge)}
                  className="w-full py-1 rounded text-[11px] font-semibold text-[#2962ff] hover:bg-[#2962ff]/10 transition-colors"
                >
                  {showTechGauge ? 'Скрыть спидометр теханализа' : 'Показать спидометр теханализа TradingView'}
                </button>

                {showTechGauge && (
                  <div className="h-[220px] rounded-lg overflow-hidden border border-[#e0e3eb] dark:border-[#2a2e39]">
                    <TradingViewWidget
                      widget="technical-analysis"
                      config={{
                        interval: '1D',
                        width: '100%',
                        height: 220,
                        isTransparent: true,
                        symbol: getWidgetChartSymbol(activePane.symbol),
                        showIntervalTabs: true,
                        displayMode: 'single',
                        locale: 'ru',
                        colorTheme: theme,
                      }}
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {/* ALERTS TAB */}
          {activeTab === 'alerts' && (
            <>
              <div className="h-[38px] px-3 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between shrink-0">
                <span className="text-[13px] font-bold">Оповещения ({alerts.length})</span>
                <button
                  onClick={onOpenAlertModal}
                  className="px-2 py-1 rounded bg-[#2962ff] text-white text-[11px] font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Создать
                </button>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-[#e0e3eb]/50 dark:divide-[#2a2e39]/50">
                {alerts.length === 0 ? (
                  <div className="p-6 text-center text-[12px] text-[#787b86]">
                    Нет активных оповещений. Нажмите «Создать», чтобы получать уведомления о достижении цены.
                  </div>
                ) : (
                  alerts.map((al) => (
                    <div key={al.id} className="p-3 space-y-1 hover:bg-[#f8f9fd] dark:hover:bg-[#1e222d]">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          onClick={() => updateActivePane({ symbol: al.symbol })}
                          className="text-[13px] font-bold hover:text-[#2962ff]"
                        >
                          {al.symbol}
                        </button>
                        <div className="flex items-center gap-1">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              al.triggered
                                ? 'bg-[#ff9800]/20 text-[#ff9800]'
                                : al.active
                                ? 'bg-[#089981]/15 text-[#089981]'
                                : 'bg-gray-500/15 text-[#787b86]'
                            }`}
                          >
                            {al.triggered ? 'Сработало' : al.active ? 'Активно' : 'Пауза'}
                          </span>
                          <button
                            onClick={() => toggleAlert(al.id)}
                            className="p-1 text-[#787b86] hover:text-[#2962ff]"
                            title="Включить/Приостановить"
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => deleteAlert(al.id)}
                            className="p-1 text-[#787b86] hover:text-[#f23645]"
                            title="Удалить"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="text-[12px] font-semibold tabular-nums">
                        Условие:{' '}
                        {al.condition === 'crossing_up' || al.condition === 'greater' ? '≥' : '≤'}{' '}
                        {al.targetPrice}
                      </div>
                      <div className="text-[11px] text-[#787b86]">{al.message}</div>
                      <div className="text-[10px] text-[#787b86]">
                        Создано: {al.createdAt} {al.triggeredAt ? `· Сработало: ${al.triggeredAt}` : ''}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {/* NEWS TAB */}
          {activeTab === 'news' && (
            <>
              <div className="h-[38px] px-3 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between shrink-0">
                <span className="text-[13px] font-bold">Лента новостей</span>
                <div className="flex rounded-md overflow-hidden border border-[#e0e3eb] dark:border-[#2a2e39] text-[11px]">
                  <button
                    onClick={() => setNewsMode('symbol')}
                    className={`px-2 py-0.5 ${newsMode === 'symbol' ? 'bg-[#2962ff] text-white' : ''}`}
                  >
                    {getShortTicker(activePane.symbol)}
                  </button>
                  <button
                    onClick={() => setNewsMode('all_symbols')}
                    className={`px-2 py-0.5 ${newsMode === 'all_symbols' ? 'bg-[#2962ff] text-white' : ''}`}
                  >
                    Все
                  </button>
                </div>
              </div>
              <div className="flex-1 min-h-0">
                <TradingViewWidget
                  widget="timeline"
                  config={{
                    feedMode: newsMode,
                    symbol: newsMode === 'symbol' ? activePane.symbol : undefined,
                    isTransparent: true,
                    displayMode: 'regular',
                    width: '100%',
                    height: '100%',
                    colorTheme: theme,
                    locale: 'ru',
                  }}
                />
              </div>
            </>
          )}

          {/* HOTLISTS TAB */}
          {activeTab === 'hotlists' && (
            <>
              <div className="h-[38px] px-3 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between shrink-0">
                <span className="text-[13px] font-bold">Лидеры рынка</span>
              </div>
              <div className="flex-1 min-h-0">
                <TradingViewWidget
                  widget="hotlists"
                  config={{
                    colorTheme: theme,
                    dateRange: '12M',
                    exchange: 'US',
                    showChart: true,
                    locale: 'ru',
                    isTransparent: true,
                    showSymbolLogo: true,
                    width: '100%',
                    height: '100%',
                  }}
                />
              </div>
            </>
          )}

          {/* CALENDAR TAB */}
          {activeTab === 'calendar' && (
            <>
              <div className="h-[38px] px-3 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between shrink-0">
                <span className="text-[13px] font-bold">Экономический календарь</span>
              </div>
              <div className="flex-1 min-h-0">
                <TradingViewWidget
                  widget="events"
                  config={{
                    colorTheme: theme,
                    isTransparent: true,
                    width: '100%',
                    height: '100%',
                    locale: 'ru',
                    importanceFilter: '-1,0,1',
                    countryFilter: 'ru,us,eu,cn,gb,jp',
                  }}
                />
              </div>
            </>
          )}

          {/* IDEAS TAB */}
          {activeTab === 'ideas' && (
            <>
              <div className="h-[38px] px-3 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between shrink-0">
                <span className="text-[13px] font-bold">Идеи сообщества</span>
                <button
                  onClick={() => setPublishIdeaOpen(true)}
                  className="px-2 py-0.5 rounded bg-[#2962ff] text-white text-[11px] font-semibold"
                >
                  + Идея
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
                {(symbolIdeas.length > 0 ? symbolIdeas : ideas).map((idea) => (
                  <div
                    key={idea.id}
                    onClick={() => setSelectedIdea(idea)}
                    className="p-3 rounded-lg border border-[#e0e3eb] dark:border-[#2a2e39] hover:border-[#2962ff] cursor-pointer transition-colors space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[#2962ff]">{idea.symbolShort}</span>
                      <span
                        className={`font-bold ${
                          idea.direction === 'long'
                            ? 'text-[#089981]'
                            : idea.direction === 'short'
                            ? 'text-[#f23645]'
                            : 'text-[#787b86]'
                        }`}
                      >
                        {idea.direction === 'long' ? 'Длинные' : idea.direction === 'short' ? 'Короткие' : 'Обзор'}
                      </span>
                    </div>
                    <div className="text-[13px] font-bold leading-snug line-clamp-2">{idea.title}</div>
                    <p className="text-[11px] text-[#787b86] line-clamp-2">{idea.summary}</p>
                    <div className="text-[11px] text-[#787b86] flex justify-between pt-1">
                      <span>от {idea.author}</span>
                      <span>🚀 {idea.likes}</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* RISK CALCULATOR TAB */}
          {activeTab === 'calc' && (
            <>
              <div className="h-[38px] px-3 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between shrink-0">
                <span className="text-[13px] font-bold">Калькулятор позиции</span>
              </div>
              <div className="p-3.5 space-y-3 overflow-y-auto text-[12px]">
                <div className="text-[11px] text-[#787b86]">
                  Инструмент: <strong className="text-[#131722] dark:text-white">{activePane.symbol}</strong> (тек. {formatPrice(curPrice)})
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-[#787b86]">Депозит ($)</label>
                    <input
                      type="number"
                      value={calcDeposit}
                      onChange={(e) => setCalcDeposit(e.target.value)}
                      className="w-full h-8 px-2 mt-1 rounded bg-[#f0f3fa] dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] tabular-nums outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#787b86]">Риск на сделку (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={calcRiskPct}
                      onChange={(e) => setCalcRiskPct(e.target.value)}
                      className="w-full h-8 px-2 mt-1 rounded bg-[#f0f3fa] dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] tabular-nums outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[11px] text-[#787b86]">Цена входа</label>
                  <input
                    type="number"
                    step="any"
                    placeholder={String(curPrice)}
                    value={calcEntry}
                    onChange={(e) => setCalcEntry(e.target.value)}
                    className="w-full h-8 px-2 mt-1 rounded bg-[#f0f3fa] dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] tabular-nums outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-[#f23645]">Стоп-лосс</label>
                    <input
                      type="number"
                      step="any"
                      placeholder={String(+(curPrice * 0.97).toFixed(2))}
                      value={calcStop}
                      onChange={(e) => setCalcStop(e.target.value)}
                      className="w-full h-8 px-2 mt-1 rounded bg-[#f0f3fa] dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] tabular-nums outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#089981]">Тейк-профит</label>
                    <input
                      type="number"
                      step="any"
                      placeholder={String(+(curPrice * 1.06).toFixed(2))}
                      value={calcTake}
                      onChange={(e) => setCalcTake(e.target.value)}
                      className="w-full h-8 px-2 mt-1 rounded bg-[#f0f3fa] dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] tabular-nums outline-none"
                    />
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-[#f8f9fd] dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] space-y-2 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[#787b86]">Сумма риска:</span>
                    <span className="font-bold text-[#f23645]">${riskUsd.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#787b86]">Реком. объём:</span>
                    <span className="font-bold text-[#2962ff]">{posSize.toFixed(3)} ед.</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#787b86]">Потенц. прибыль:</span>
                    <span className="font-bold text-[#089981]">+${(posSize * takeDist).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-[#e0e3eb] dark:border-[#2a2e39]">
                    <span className="text-[#787b86]">Соотношение R:R:</span>
                    <span className="font-bold text-[14px]">1 : {rrRatio.toFixed(2)}</span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Far-Right Icon Rail (44px) — Exact 1:1 TradingView Right Toolbar */}
      <div className="w-[44px] h-full flex flex-col items-center py-2 gap-1 shrink-0 bg-white dark:bg-[#131722]">
        {railItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => toggleTab(item.id)}
              title={item.label}
              className={`relative w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                active
                  ? 'bg-[#2962ff]/15 text-[#2962ff]'
                  : 'text-[#6a6d78] dark:text-[#787b86] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] hover:text-[#131722] dark:hover:text-white'
              }`}
            >
              {item.icon}
              {item.badge != null && item.badge > 0 && (
                <span className="absolute top-1 right-1 min-w-[14px] h-[14px] px-1 rounded-full bg-[#2962ff] text-white text-[9px] font-bold flex items-center justify-center">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
