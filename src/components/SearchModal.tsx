import React, { useState, useEffect, useRef } from 'react';
import { Search, X, Plus, LineChart, ExternalLink, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CATALOG_SYMBOLS } from '../data/catalog';
import { SearchSymbolItem } from '../types/market';
import { SymbolLogo } from './SymbolLogo';
import { searchSymbolsSmart } from '../utils/clientData';

const SEARCH_TABS = [
  { id: 'all', label: 'Все' },
  { id: 'stocks', label: 'Акции' },
  { id: 'crypto', label: 'Криптовалюты' },
  { id: 'forex', label: 'Форекс' },
  { id: 'futures', label: 'Фьючерсы' },
  { id: 'index', label: 'Индексы' },
  { id: 'funds', label: 'Фонды' },
  { id: 'bond', label: 'Облигации' },
];

const TYPE_RU: Record<string, string> = {
  stock: 'акция',
  dr: 'депозит. расп.',
  crypto: 'крипто',
  spot: 'крипто',
  swap: 'фьючерс/своп',
  forex: 'форекс',
  futures: 'фьючерс',
  index: 'индекс',
  fund: 'ETF / фонд',
  bond: 'облигация',
  commodity: 'сырьё',
};

export const SearchModal: React.FC = () => {
  const {
    searchOpen,
    setSearchOpen,
    searchTargetMode,
    openChart,
    openSymbolPage,
    addSymbolToWatchlist,
    updateActivePane,
    activePane,
    pushToast,
  } = useApp();

  const [query, setQuery] = useState('');
  const [activeType, setActiveType] = useState('all');
  const [results, setResults] = useState<SearchSymbolItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => inputRef.current?.focus(), 40);
      setHighlightIdx(0);
    }
  }, [searchOpen]);

  // Map catalog fallback
  const catalogItems: SearchSymbolItem[] = CATALOG_SYMBOLS.filter((s) => {
    if (activeType === 'stocks') return s.category === 'stocks-ru' || s.category === 'stocks-us';
    if (activeType === 'crypto') return s.category === 'crypto';
    if (activeType === 'forex') return s.category === 'forex';
    if (activeType === 'futures') return s.category === 'futures';
    if (activeType === 'index') return s.category === 'indices';
    return true;
  }).map((s) => ({
    fullSymbol: s.fullSymbol,
    symbol: s.symbol,
    description: s.nameRu,
    exchange: s.exchange,
    type: s.category === 'stocks-ru' || s.category === 'stocks-us' ? 'stock' : s.category === 'indices' ? 'index' : s.category,
    currency: s.currency,
    logoid: s.logoid,
    baseLogoid: s.baseLogoid,
    currencyLogoid: s.currencyLogoid,
  }));

  useEffect(() => {
    if (!searchOpen) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(catalogItems);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const found = await searchSymbolsSmart(trimmed, activeType, controller.signal);
        if (Array.isArray(found) && found.length > 0) {
          setResults(found);
        } else {
          const low = trimmed.toLowerCase();
          setResults(
            catalogItems.filter(
              (c) =>
                c.symbol.toLowerCase().includes(low) ||
                c.description.toLowerCase().includes(low) ||
                c.fullSymbol.toLowerCase().includes(low)
            )
          );
        }
        setHighlightIdx(0);
      } catch {
        // aborted or network
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, activeType, searchOpen]);

  if (!searchOpen) return null;

  const handleSelect = (item: SearchSymbolItem, forcePage = false) => {
    setSearchOpen(false);
    setQuery('');
    if (forcePage) {
      openSymbolPage(item.fullSymbol);
      return;
    }
    if (searchTargetMode === 'watchlist') {
      addSymbolToWatchlist(item.fullSymbol);
    } else if (searchTargetMode === 'compare') {
      const next = activePane.compareSymbols.includes(item.fullSymbol)
        ? activePane.compareSymbols
        : [...activePane.compareSymbols, item.fullSymbol];
      updateActivePane({ compareSymbols: next });
      pushToast('Инструмент добавлен для сравнения', item.fullSymbol, 'success');
    } else if (searchTargetMode === 'symbol') {
      openSymbolPage(item.fullSymbol);
    } else {
      openChart(item.fullSymbol);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && results[highlightIdx]) {
      e.preventDefault();
      handleSelect(results[highlightIdx]);
    }
  };

  const modalHeading =
    searchTargetMode === 'watchlist'
      ? 'Добавить инструмент в список котировок'
      : searchTargetMode === 'compare'
      ? 'Сравнить инструмент на графике'
      : 'Поиск инструментов';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-start justify-center pt-8 sm:pt-14 px-3"
      onClick={() => setSearchOpen(false)}
    >
      <div
        className="w-full max-w-[760px] bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title bar */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#e0e3eb] dark:border-[#2a2e39]">
          <h3 className="text-[16px] font-bold text-[#131722] dark:text-white">{modalHeading}</h3>
          <button
            onClick={() => setSearchOpen(false)}
            className="p-1.5 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#6a6d78]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Input */}
        <div className="px-5 py-3 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center gap-3">
          <Search className="w-5 h-5 text-[#6a6d78] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Введите тикер или название (например: SBER, GAZP, BTCUSDT, NVDA, USDRUB, GOLD)..."
            className="w-full bg-transparent text-[15px] text-[#131722] dark:text-white placeholder-[#787b86] outline-none"
          />
          {loading && <Loader2 className="w-4 h-4 animate-spin text-[#2962ff] shrink-0" />}
          {query && (
            <button onClick={() => setQuery('')} className="text-[#787b86] hover:text-[#131722] dark:hover:text-white">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Category filter tabs */}
        <div className="px-5 py-2.5 flex items-center gap-1.5 overflow-x-auto tv-hide-scrollbar border-b border-[#e0e3eb] dark:border-[#2a2e39]">
          {SEARCH_TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveType(t.id)}
              className={`px-3 py-1 rounded-full text-[13px] font-medium whitespace-nowrap transition-colors ${
                activeType === t.id
                  ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
                  : 'bg-[#f0f3fa] dark:bg-[#2a2e39] text-[#131722] dark:text-[#d1d4dc] hover:bg-[#e3e7f1] dark:hover:bg-[#363a45]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Results list */}
        <div className="overflow-y-auto divide-y divide-[#e0e3eb]/60 dark:divide-[#2a2e39]/60 flex-1">
          {query.trim().length >= 2 &&
            /^[A-Za-z0-9_.:!\-\/]{2,32}$/.test(query.trim()) &&
            !results.some(
              (r) =>
                r.fullSymbol.toUpperCase() === query.trim().toUpperCase() ||
                r.symbol.toUpperCase() === query.trim().toUpperCase()
            ) && (
              <div
                onClick={() => {
                  const raw = query.trim().toUpperCase().replace(/\//g, '');
                  const full = raw.includes(':')
                    ? raw
                    : raw.endsWith('USDT')
                    ? `BINANCE:${raw}`
                    : /^[A-Z]{6}$/.test(raw)
                    ? `FX:${raw}`
                    : raw;
                  handleSelect({
                    fullSymbol: full,
                    symbol: full.includes(':') ? full.split(':')[1] : full,
                    description: 'Прямой тикер TradingView (любая биржа и пара)',
                    exchange: full.includes(':') ? full.split(':')[0] : 'TV',
                    type: 'stock',
                  });
                }}
                className="px-5 py-2.5 flex items-center justify-between gap-3 cursor-pointer bg-[#2962ff]/5 hover:bg-[#2962ff]/12 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-7 h-7 rounded-full bg-[#2962ff] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                    TV
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-bold text-[#2962ff] truncate">
                      Открыть {query.trim().toUpperCase()}
                    </div>
                    <div className="text-[11px] text-[#787b86] truncate">
                      Открыть любую пару TradingView напрямую (формат БИРЖА:ТИКЕР или ТИКЕР)
                    </div>
                  </div>
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded bg-[#2962ff] text-white font-semibold shrink-0">
                  Открыть
                </span>
              </div>
            )}

          {results.length === 0 && !loading ? (
            <div className="py-12 text-center text-[#787b86] text-[14px]">
              По запросу «{query}» инструменты не найдены. Попробуйте латинский тикер (SBER, BTC, AAPL, EURUSD).
            </div>
          ) : (
            results.map((item, idx) => (
              <div
                key={`${item.fullSymbol}-${idx}`}
                onMouseEnter={() => setHighlightIdx(idx)}
                onClick={() => handleSelect(item)}
                className={`px-5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                  idx === highlightIdx
                    ? 'bg-[#f0f3fa] dark:bg-[#2a2e39]'
                    : 'hover:bg-[#f8f9fd] dark:hover:bg-[#262b38]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <SymbolLogo
                    fullSymbol={item.fullSymbol}
                    logoid={item.logoid}
                    baseLogoid={item.baseLogoid}
                    currencyLogoid={item.currencyLogoid}
                    size={28}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[14px] text-[#131722] dark:text-white">
                        {item.symbol}
                      </span>
                      <span className="text-[12px] text-[#6a6d78] dark:text-[#787b86] truncate">
                        {item.description}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden sm:inline text-[11px] uppercase tracking-wide text-[#787b86]">
                    {TYPE_RU[item.type] || item.type}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#e0e3eb]/70 dark:bg-[#131722] text-[#131722] dark:text-[#d1d4dc]">
                    {item.exchange || 'GLOBAL'}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      addSymbolToWatchlist(item.fullSymbol);
                    }}
                    className="p-1.5 rounded-md hover:bg-[#2962ff]/15 text-[#787b86] hover:text-[#2962ff]"
                    title="Добавить в котировки"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelect(item, true);
                    }}
                    className="p-1.5 rounded-md hover:bg-[#2962ff]/15 text-[#787b86] hover:text-[#2962ff]"
                    title="Страница обзора инструмента"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelect(item, false);
                    }}
                    className="p-1.5 rounded-md bg-[#2962ff]/10 text-[#2962ff] hover:bg-[#2962ff] hover:text-white transition-colors"
                    title="Открыть на Суперграфике"
                  >
                    <LineChart className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer hint */}
        <div className="px-5 py-2 bg-[#f8f9fd] dark:bg-[#131722] border-t border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between text-[11px] text-[#787b86]">
          <span>Прямой поиск по базе официального TradingView (МосБиржа, NASDAQ, NYSE, Binance, Forex, CME)</span>
          <span className="hidden sm:inline">↑↓ выбор · Enter открыть · Esc закрыть</span>
        </div>
      </div>
    </div>
  );
};
