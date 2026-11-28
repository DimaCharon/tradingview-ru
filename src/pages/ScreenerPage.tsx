import React, { useState, useEffect } from 'react';
import { Search, LineChart, Plus, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TradingViewWidget } from '../components/TradingViewWidget';
import { SymbolLogo } from '../components/SymbolLogo';
import { QuoteData } from '../types/market';
import { formatPrice, formatPercent, formatCompact, getTechRating } from '../utils/format';

type ScreenerTab = 'america' | 'russia' | 'crypto' | 'forex' | 'crypto_mkt';

export const ScreenerPage: React.FC = () => {
  const { theme, searchParams, openChart, openSymbolPage, addSymbolToWatchlist } = useApp();
  const [tab, setTab] = useState<ScreenerTab>((searchParams.get('tab') as ScreenerTab) || 'america');

  // Russia live screener state
  const [ruRows, setRuRows] = useState<QuoteData[]>([]);
  const [ruLoading, setRuLoading] = useState(false);
  const [ruSearch, setRuSearch] = useState('');
  const [ruSort, setRuSort] = useState<'volume' | 'gainers' | 'losers' | 'cap' | 'volatile'>('cap');

  useEffect(() => {
    const p = searchParams.get('tab') as ScreenerTab | null;
    if (p) setTab(p);
  }, [searchParams]);

  useEffect(() => {
    if (tab !== 'russia') return;
    let stop = false;
    const load = async () => {
      setRuLoading(true);
      try {
        const q = new URLSearchParams({ market: 'russia', sort: ruSort, limit: '60' });
        if (ruSearch.trim()) q.set('search', ruSearch.trim());
        const r = await fetch(`/api/scanner?${q.toString()}`);
        const d = await r.json();
        if (!stop) setRuRows(d.rows || []);
      } catch {
        if (!stop) setRuRows([]);
      } finally {
        if (!stop) setRuLoading(false);
      }
    };
    const t = setTimeout(load, 150);
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [tab, ruSort, ruSearch]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div>
        <h1 className="text-[28px] font-bold">Скринеры TradingView</h1>
        <p className="text-[14px] text-[#6a6d78] dark:text-[#787b86]">
          Фильтруйте акции, криптовалюты и валютные пары по фундаментальным и техническим показателям.
        </p>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto tv-hide-scrollbar">
        {[
          { id: 'america', label: 'Скринер акций США (Official)' },
          { id: 'russia', label: 'Скринер акций России (МосБиржа Live)' },
          { id: 'crypto', label: 'Скринер криптопар' },
          { id: 'crypto_mkt', label: 'Рынок криптовалют' },
          { id: 'forex', label: 'Скринер Форекс' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as ScreenerTab)}
            className={`px-4 py-2 rounded-full text-[13px] font-semibold whitespace-nowrap transition-colors ${
              tab === t.id
                ? 'bg-[#2962ff] text-white'
                : 'bg-[#f0f3fa] dark:bg-[#1e222d] hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'russia' ? (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row justify-between gap-3">
            <div className="flex gap-1.5 flex-wrap">
              {[
                { id: 'cap', label: 'Капитализация' },
                { id: 'volume', label: 'Оборот' },
                { id: 'gainers', label: 'Лидеры роста' },
                { id: 'losers', label: 'Лидеры падения' },
                { id: 'volatile', label: 'Волатильность' },
              ].map((s) => (
                <button
                  key={s.id}
                  onClick={() => setRuSort(s.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold ${
                    ruSort === s.id
                      ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
                      : 'bg-[#f0f3fa] dark:bg-[#1e222d]'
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
                value={ruSearch}
                onChange={(e) => setRuSearch(e.target.value)}
                placeholder="Поиск тикера РФ (SBER, GAZP...)"
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#f0f3fa] dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] text-[13px] outline-none"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#131722] overflow-x-auto">
            <table className="w-full text-[13px] text-left">
              <thead className="text-[11px] uppercase text-[#787b86] bg-[#f8f9fd] dark:bg-[#181c27] border-b border-[#e0e3eb] dark:border-[#2a2e39]">
                <tr>
                  <th className="py-3 px-4">Тикер</th>
                  <th className="py-3 px-3 text-right">Цена (RUB)</th>
                  <th className="py-3 px-3 text-right">Изм. %</th>
                  <th className="py-3 px-3 text-right">Объём</th>
                  <th className="py-3 px-3 text-right">Кап-ция</th>
                  <th className="py-3 px-3 text-right">P/E</th>
                  <th className="py-3 px-3">Рейтинг ТА</th>
                  <th className="py-3 px-4 text-right">График</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e0e3eb]/50 dark:divide-[#2a2e39]/50 tabular-nums">
                {ruLoading ? (
                  <tr>
                    <td colSpan={8} className="py-14 text-center text-[#787b86]">
                      <Loader2 className="w-5 h-5 animate-spin inline mr-2 text-[#2962ff]" /> Загрузка акций МосБиржи...
                    </td>
                  </tr>
                ) : (
                  ruRows.map((r) => {
                    const rating = getTechRating(r.recommend);
                    return (
                      <tr
                        key={r.fullSymbol}
                        onClick={() => openSymbolPage(r.fullSymbol)}
                        className="hover:bg-[#f0f3fa]/60 dark:hover:bg-[#1e222d] cursor-pointer"
                      >
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <SymbolLogo fullSymbol={r.fullSymbol} logoid={r.logoid} size={26} />
                            <div>
                              <div className="font-bold text-[#2962ff]">{r.symbol}</div>
                              <div className="text-[11px] text-[#787b86] truncate max-w-[200px]">{r.description}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold">{formatPrice(r.close, 'RUB')}</td>
                        <td className={`py-2.5 px-3 text-right font-bold ${(r.change ?? 0) >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}`}>
                          {formatPercent(r.change)}
                        </td>
                        <td className="py-2.5 px-3 text-right">{formatCompact(r.volume)}</td>
                        <td className="py-2.5 px-3 text-right">{formatCompact(r.marketCap)}</td>
                        <td className="py-2.5 px-3 text-right">{r.pe ? r.pe.toFixed(1) : '—'}</td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${rating.colorClass} ${rating.bgClass}`}>
                            {rating.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => addSymbolToWatchlist(r.fullSymbol)}
                              className="p-1.5 rounded hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39]"
                              title="Добавить в котировки"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => openChart(r.fullSymbol)}
                              className="px-2.5 h-7 rounded bg-[#2962ff]/12 hover:bg-[#2962ff] text-[#2962ff] hover:text-white text-[12px] font-semibold inline-flex items-center gap-1"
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
      ) : tab === 'crypto_mkt' ? (
        <div className="h-[720px] rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] overflow-hidden bg-white dark:bg-[#131722]">
          <TradingViewWidget
            widget="crypto-mkt-screener"
            height={720}
            config={{
              width: '100%',
              height: 720,
              defaultColumn: 'overview',
              screener_type: 'crypto_mkt',
              displayCurrency: 'USD',
              colorTheme: theme,
              locale: 'ru',
            }}
          />
        </div>
      ) : (
        <div className="h-[720px] rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] overflow-hidden bg-white dark:bg-[#131722]">
          <TradingViewWidget
            widget="screener"
            height={720}
            config={{
              width: '100%',
              height: 720,
              defaultColumn: 'overview',
              defaultScreen: tab === 'america' ? 'most_capitalized' : 'general',
              market: tab,
              showToolbar: true,
              colorTheme: theme,
              locale: 'ru',
            }}
          />
        </div>
      )}
    </div>
  );
};
