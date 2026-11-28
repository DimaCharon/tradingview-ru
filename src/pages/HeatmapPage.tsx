import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { TradingViewWidget } from '../components/TradingViewWidget';

type HeatmapTab = 'stocks' | 'crypto' | 'etf' | 'forex';

export const HeatmapPage: React.FC = () => {
  const { theme, searchParams } = useApp();
  const [tab, setTab] = useState<HeatmapTab>((searchParams.get('tab') as HeatmapTab) || 'stocks');

  useEffect(() => {
    const t = searchParams.get('tab') as HeatmapTab | null;
    if (t) setTab(t);
  }, [searchParams]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div>
        <h1 className="text-[28px] font-bold">Тепловые карты рынков</h1>
        <p className="text-[14px] text-[#6a6d78] dark:text-[#787b86]">
          Мгновенный визуальный срез по секторам, капитализации и динамике цен в реальном времени.
        </p>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto tv-hide-scrollbar">
        {[
          { id: 'stocks', label: 'Акции (S&P 500)' },
          { id: 'crypto', label: 'Криптовалюты' },
          { id: 'etf', label: 'ETF фонды' },
          { id: 'forex', label: 'Валюты Форекс' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as HeatmapTab)}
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

      <div className="h-[720px] rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] overflow-hidden bg-white dark:bg-[#131722]">
        {tab === 'stocks' && (
          <TradingViewWidget
            widget="stock-heatmap"
            height={720}
            config={{
              exchanges: [],
              dataSource: 'SPX500',
              grouping: 'sector',
              blockSize: 'market_cap_basic',
              blockColor: 'change',
              locale: 'ru',
              colorTheme: theme,
              hasTopBar: true,
              isDataSetEnabled: true,
              isZoomEnabled: true,
              hasSymbolTooltip: true,
              width: '100%',
              height: 720,
            }}
          />
        )}
        {tab === 'crypto' && (
          <TradingViewWidget
            widget="crypto-coins-heatmap"
            height={720}
            config={{
              dataSource: 'Crypto',
              blockSize: 'market_cap_calc',
              blockColor: '24h_close_change|5',
              locale: 'ru',
              colorTheme: theme,
              hasTopBar: true,
              isDataSetEnabled: true,
              isZoomEnabled: true,
              hasSymbolTooltip: true,
              width: '100%',
              height: 720,
            }}
          />
        )}
        {tab === 'etf' && (
          <TradingViewWidget
            widget="etf-heatmap"
            height={720}
            config={{
              dataSource: 'AllUSEtf',
              blockSize: 'volume',
              blockColor: 'change',
              grouping: 'asset_class',
              locale: 'ru',
              colorTheme: theme,
              hasTopBar: true,
              isDataSetEnabled: true,
              isZoomEnabled: true,
              hasSymbolTooltip: true,
              width: '100%',
              height: 720,
            }}
          />
        )}
        {tab === 'forex' && (
          <TradingViewWidget
            widget="forex-heat-map"
            height={720}
            config={{
              width: '100%',
              height: 720,
              currencies: ['EUR', 'USD', 'JPY', 'GBP', 'CHF', 'AUD', 'CAD', 'CNY', 'RUB'],
              isTransparent: false,
              colorTheme: theme,
              locale: 'ru',
            }}
          />
        )}
      </div>
    </div>
  );
};
