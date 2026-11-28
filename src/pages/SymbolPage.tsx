import React, { useState } from 'react';
import { LineChart, Plus, ArrowLeft, Bell } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TradingViewWidget } from '../components/TradingViewWidget';
import { getWidgetChartSymbol } from '../utils/format';

interface SymbolPageProps {
  symbol: string;
}

export const SymbolPage: React.FC<SymbolPageProps> = ({ symbol }) => {
  const { theme, navigate, openChart, addSymbolToWatchlist, addAlert, getPrice } = useApp();
  const [tab, setTab] = useState<'overview' | 'financials' | 'technicals' | 'news'>('overview');

  const decodedSymbol = decodeURIComponent(symbol);
  const embedSymbol = getWidgetChartSymbol(decodedSymbol);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Breadcrumb & quick actions */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <button
          onClick={() => navigate('/markets')}
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#6a6d78] hover:text-[#2962ff]"
        >
          <ArrowLeft className="w-4 h-4" /> Назад к рынкам
        </button>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => addSymbolToWatchlist(decodedSymbol)}
            className="h-9 px-3.5 rounded-lg border border-[#e0e3eb] dark:border-[#2a2e39] hover:border-[#2962ff] text-[13px] font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> В котировки
          </button>
          <button
            onClick={() =>
              addAlert({
                symbol: decodedSymbol,
                condition: 'crossing_up',
                targetPrice: +(getPrice(decodedSymbol) * 1.02).toFixed(2),
                message: `${decodedSymbol}: +2% движение`,
                active: true,
              })
            }
            className="h-9 px-3.5 rounded-lg border border-[#e0e3eb] dark:border-[#2a2e39] hover:border-[#2962ff] text-[13px] font-semibold flex items-center gap-1.5"
          >
            <Bell className="w-4 h-4" /> Быстрое оповещение
          </button>
          <button
            onClick={() => openChart(decodedSymbol)}
            className="h-9 px-4 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white text-[13px] font-semibold flex items-center gap-1.5"
          >
            <LineChart className="w-4 h-4" /> Открыть на Суперграфике
          </button>
        </div>
      </div>

      {/* Official TradingView Symbol Info Header */}
      <div className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#131722] overflow-hidden">
        <TradingViewWidget
          widget="symbol-info"
          height={175}
          config={{
            symbol: embedSymbol,
            width: '100%',
            locale: 'ru',
            colorTheme: theme,
            isTransparent: true,
          }}
        />
      </div>

      {/* Section tabs */}
      <div className="flex items-center gap-2 border-b border-[#e0e3eb] dark:border-[#2a2e39] pb-2">
        {[
          { id: 'overview', label: 'Обзор и график' },
          { id: 'technicals', label: 'Технический анализ' },
          { id: 'financials', label: 'Финансы и профиль' },
          { id: 'news', label: 'Новости' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`px-4 py-2 rounded-full text-[13px] font-semibold transition-colors ${
              tab === t.id
                ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
                : 'hover:bg-[#f0f3fa] dark:hover:bg-[#1e222d]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Main Chart (always prominent in overview) */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="h-[520px] rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] overflow-hidden bg-white dark:bg-[#131722]">
            <TradingViewWidget
              widget="advanced-chart"
              height={520}
              config={{
                autosize: true,
                symbol: embedSymbol,
                interval: 'D',
                timezone: 'Europe/Moscow',
                theme: theme,
                style: '1',
                locale: 'ru',
                allow_symbol_change: true,
                hide_side_toolbar: false,
                withdateranges: true,
                support_host: 'https://www.tradingview.com',
              }}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#131722] p-4 space-y-2">
              <h3 className="text-[16px] font-bold">Технический анализ TradingView</h3>
              <div className="h-[420px]">
                <TradingViewWidget
                  widget="technical-analysis"
                  height={420}
                  config={{
                    interval: '1D',
                    width: '100%',
                    height: 420,
                    isTransparent: true,
                    symbol: decodedSymbol,
                    showIntervalTabs: true,
                    displayMode: 'multiple',
                    locale: 'ru',
                    colorTheme: theme,
                  }}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#131722] p-4 space-y-2">
              <h3 className="text-[16px] font-bold">Профиль инструмента</h3>
              <div className="h-[420px]">
                <TradingViewWidget
                  widget="symbol-profile"
                  height={420}
                  config={{
                    width: '100%',
                    height: 420,
                    isTransparent: true,
                    colorTheme: theme,
                    symbol: decodedSymbol,
                    locale: 'ru',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'technicals' && (
        <div className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#131722] p-4 h-[520px]">
          <TradingViewWidget
            widget="technical-analysis"
            height={480}
            config={{
              interval: '1D',
              width: '100%',
              height: 480,
              isTransparent: true,
              symbol: decodedSymbol,
              showIntervalTabs: true,
              displayMode: 'multiple',
              locale: 'ru',
              colorTheme: theme,
            }}
          />
        </div>
      )}

      {tab === 'financials' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#131722] p-4 h-[620px]">
            <TradingViewWidget
              widget="financials"
              height={590}
              config={{
                isTransparent: true,
                largeChartUrl: '',
                displayMode: 'regular',
                width: '100%',
                height: 590,
                colorTheme: theme,
                symbol: decodedSymbol,
                locale: 'ru',
              }}
            />
          </div>
          <div className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#131722] p-4 h-[620px]">
            <TradingViewWidget
              widget="symbol-profile"
              height={590}
              config={{
                width: '100%',
                height: 590,
                isTransparent: true,
                colorTheme: theme,
                symbol: decodedSymbol,
                locale: 'ru',
              }}
            />
          </div>
        </div>
      )}

      {tab === 'news' && (
        <div className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#131722] p-4 h-[560px]">
          <TradingViewWidget
            widget="timeline"
            height={530}
            config={{
              feedMode: 'symbol',
              symbol: decodedSymbol,
              isTransparent: true,
              displayMode: 'regular',
              width: '100%',
              height: 530,
              colorTheme: theme,
              locale: 'ru',
            }}
          />
        </div>
      )}
    </div>
  );
};
